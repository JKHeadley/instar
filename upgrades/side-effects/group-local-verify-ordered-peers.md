# Side Effects of Ordered Verification Across Two Machines

**Version / slug:** local-verify-ordered-peers
**Date:** 2026-12-21
**Author:** Echo
**Second-pass reviewer:** Operations reviewed slot admission and both restart boundaries on the private source. Full activation review remains separate.
**Change class:** capability — ladder: entry: localVerify.peerSlots

## Summary of the change

The coordinator can use its own free slot to check the fourth change against three predicted landings. The first worker moves through those earlier changes as they land.

## Decision-point inventory

The coordinator checks permission, peer identity, free slots, lease, policy, queue order, repair priority and actual heads. The worker checks the plan and reconstructs it independently. The coordinator checks terminal evidence and exit, then proves actual landings and checks the current merge preview. The normal merge process retains the final decision.

## 1. Over-block

An uncertain attempt retains its slot until the coordinator has signed terminal evidence and positive exit confirmation. A damaged journal can block unrelated changes when the affected identities are unknown. Preserve the records and consult Operations on the journal alarm. The fast worker may have to wait if it catches the helper and there is no independent eligible change. Measure that time. A local helper delays main coverage. Three landings can share one later check. Never delay an ordinary landing solely for this experiment. Missing or damaged holder evidence fences the slot even after process exit. Reconcile with the supervisor before reuse.

## 2. Under-block

A late answer, reused attempt, stale lease or a main change between reads could otherwise promote the wrong result. Keep every head in the plan and verify the first parent and tree of each landing. Reject a different live merge tree even after a release. Retire the original claim before reassignment. A failed write gives no evidence of retirement.

## 3. Level-of-abstraction fit

The service that owns the queue also owns reservations and advancement. The worker advertises positive vacancy only with a verified holder snapshot. A missing field excludes the experiment. The existing signed worker protocol carries the full ordered plan. Each worker computes its own Git objects.

## 4. Signal vs authority compliance

A forecast, an audit event or a worker reporting an empty slot cannot grant credit. The existing full suite, peer signatures and merge checks still apply.

## 4b. Judgment-point check

Operations chooses any real budget and cutoff after review. The private test harness supplies explicit fixture limits. The disabled startup grant requires a matching permission. It limits the coordinator to a single opening of 65 minutes. The earlier single-machine permission cannot authorize the second machine.

## 5. Interactions

Repair priority applies during prediction and again before the helper starts. A failed ordinary result stands. A speculative failure and a displaced predecessor create one ordinary retry for the dependent change. Keep its link to the speculative attempt. Compare failed files only for the same head, tree, policy and verifier. Missing signatures or file-level evidence cannot establish recurrence.

## 6. External surfaces

The authenticated verification status can show the ordered experiment and latest disposition. There is no new endpoint. Existing users have no setup step.

## 6b. Operator-surface quality

The status remains read-only. Its purpose is to show progress or a reason to wait. It adds no destructive command, primary identifier or dashboard layout. No mobile view changed.

## 6c. Delight the user

A second machine can work ahead while a user waits for earlier changes. Benefits depend on availability, queue depth, failures and catch-up time.

## 7. Multi-machine posture

The coordinator records attempts and elapsed time on its own clock. Worker clocks can disagree. Only a healthy coordinator and a distinct trusted worker with matching verifier and policy qualify. A future deployment needs coordinated review of all participating builds.

## 8. Rollback cost

Stop new admissions first. Preserve both journals, the queue, signatures and stack dependencies. Reconcile every active or disputed attempt before reverting. A restart after reservation but before a durable initial outcome requires investigation. An explicitly unarmed attempt can return singly. A missing result or expired lease cannot establish cancellation. Never refund the opening. Keep the ordinary single-slot setting. A missing grant cannot erase an intact reservation. If a claimed success reached the journal, repeated boots reconcile it without publishing again. If it did not, one fallback remains. Missing signatures or damaged evidence keep ownership fenced. Restore matching builds before allowing either machine to accept new work.

## Conclusion

The production route defaults to disabled and needs a coordinated installation and activation review.

## Second-pass review
**Reviewer:** Operations

Operations identified two issues during independent review. The worker originally required two numbered slots. The corrected path uses a single unnumbered worker and rejects unknown vacancy. A second issue could send an already recorded success back for an ordinary check after a restart. The coordinator now reads the exact journal result before filtering. Operations independently reproduced the private tree and checked the 14 local cases, including both crash images through two boots. This review covers the private code only.

### Pair credit

Independent review of the first implementation held it over the missed send, lease change and unknown journal identity. The revision adds explicit pre-send evidence, retirement without credit and a visible stop for unreadable identity. Operations reproduced the revised tree and passed private review. Repeated reconciliation alerts are suppressed for each attempt and reason within one coordinator process. A restart may raise an unresolved alert again. Polling continues at the usual interval. Immediate successful retirement raises no alert. This review grants no activation.

## Evidence pointers

See the ordered peer specification, ordered Git and timing tests, peer verifier cases and the two HTTP worker lifecycle fixtures.

## Class-Closure Declaration

The experiment covers two machines and up to three predecessors. Rental qualification, activation and a third machine are outside this proof.

## Pair credit

### Side-Effects Review — Checking two waiting changes together

**Version / slug:** local-verify-pair-credit
**Date:** 2026-12-21
**Author:** Echo
**Second-pass reviewer:** Operations independently reviewed the implementation, recovery and side effects.
**Change class:** capability — ladder: entry: localVerify.peerSlots

#### Summary of the change

The coordinator can use a reviewed trial permission to verify a second change against the first change's predicted landing. A passing second job remains provisional until the first change lands. A lost reply preserves the disputed attempt. The original serial path stays available.

#### Decision-point inventory

Admission now requires both observed slots, fresh ordinary changes, current queue order and a live grant. Recovery tracks both attempts through restart. Promotion checks both signed results and the live preview. The observer records elapsed time and outcomes.

#### 1. Over-block

An unanswered request can still be in transit. A vacant slot alone cannot prove cancellation. The coordinator can leave the matching work blocked if a signed terminal answer is lost. Missing current permission can prevent another second start, including a previously planned one. A restart before pairing loses the opportunity because later status cannot establish the initial vacancy.

If the coordinator cannot identify the attempts at risk, it stops all new pull request starts, including unrelated changes and repairs. This affects both local and peer placement. Checks of main keep their existing rules. The coordinator reports `journal-unavailable` in the authenticated status view, records the block in the audit log and raises `local-verify:pair-journal-unavailable`. A damaged entry could describe any change, so selecting an apparently unrelated change would risk a duplicate. This stop can last until Operations recovers the evidence.

#### 2. Under-block

A release after the first landing can change the files that a second change would put on main. The trial excludes the release bridge and stale preview computation. Matching file trees from different attempts cannot establish the original proof. A repair pause must also reach the final dispatch check.

#### 3. Level-of-abstraction fit

The coordinator owns the queue and spending decision. Existing worker routes, lease checks and peer signatures supply the evidence. A reporting tool has no authority to admit jobs, write results or publish changes.

#### 4. Signal vs authority compliance

Timing governs continuation of the experiment only. It cannot turn a red result green or erase an ordinary failure. Queue labels affect priority. A label cannot identify every known fault. Operations records that judgment before moving a repair to the front.

#### 4b. Judgment-point check

The reviewed scope permits three openings, one at a time. An elapsed time of at least 2,072 seconds stops further openings. A slower pair can still earn credit. The recurring model review evaluates total landing cost and uncertainty. Additional machine or slot authority requires a separate decision.

#### 5. Interactions

Preserve worker health, local disk limits, existing retry rules and the failure record. Two jobs can compete for memory and processor time. Both slots must be healthy at admission and each worker check remains in force. Installation must coordinate the verifier version on both machines. An update cannot manufacture a grant.

#### 6. External surfaces

The authenticated verification view adds a summary when the installation has trial state. It omits raw proofs and permission contents. No new external route, recipient, network write or public message is introduced.

#### 6b. Operator-surface quality

No dashboard controls or destructive actions change. The existing status view remains the primary way to inspect verification. The awareness entry explains what the summary means and when further verification is required.

#### 6c. Delight the user

The ordinary queue keeps its order and an eligible second change needs no repeated request. Retaining failed attempts and counting wasted time makes a disappointing outcome visible.

#### 7. Multi-machine posture

Machine-local by design. The owner provisions permission on the coordinator. The signed results identify a single worker and its physical slots. Copying a grant to a new lease or machine would authorize work twice. The existing peer protocol carries the answers. This change creates no user notices, links or transferable conversation state.

machine-local-justification: hardware-bound-resource

#### 8. Rollback cost

Stop admitting additional jobs. Allow accepted attempts to finish and resolve their evidence before restoring ordinary configuration. Retain the ledger and never restore an earlier count. Reverting executable changes requires coordinated installation and verification of each runtime version.

##### Recovering interrupted sends

* A reservation spends an opening. If the first outcome write is missing or damaged, preserve the files and follow the journal alarm procedure below. Missing data never proves that nothing was sent.
* The coordinator syncs an explicit unarmed outcome before saving the queue marker. A restart with that intact outcome records that the child was never sent and returns it for ordinary verification. The count stays spent and further pairs stop.
* The coordinator syncs the armed state before transport. A crash between those steps is indistinguishable from a lost reply. The coordinator raises `local-verify:pair-reconciliation`, keeps the attempt reserved and polls the pinned worker. A free slot, a cancellation reply or elapsed time alone cannot release it. If the worker never received it, automatic reconciliation can remain blocked. Operations must preserve the request, inspect both sides and coordinate recovery before releasing anything. Never send the old request again.
* A new lease held by the original coordinator permits retirement only. The current key must authenticate the original worker, attempt, slot, request and old lease. A fresh status from that same endpoint must confirm exit. Recheck ownership before recording the outcome. Preserve genuine failures in the original evidence. No old result grants credit on the new lease. Ordinary work starts singly under the new lease.

##### Journal alarm procedure

Keep the damaged state, the audit log and both worker records. Stop new dispatch while Operations reconciles each original attempt. Restore a verified, consistent snapshot of the queue, stack intents, reservations and outcomes with all spent openings and stops preserved. Verify the current owner, lease and keys. Restart and inspect the reservation list and alarm before resuming. If a current snapshot cannot be proved, keep the stop in place. Never clear the directory, substitute a grant, reconstruct a missing unarmed record from vacancy or use an older snapshot to refill the budget.

#### Conclusion

The trial is bounded and defaults to ordinary behavior. It requires separate operational review. Its throughput benefit is unmeasured.

#### Evidence pointers

See the local verification pair credit specification, convergence report, coordinator fixtures, slot and timing controls, integration and lifecycle checks.

#### Class-Closure Declaration

A second job can enter through several scheduling paths. Apply the active pause to both local and remote placement, repeat admission immediately before sending and bind every credit check to the two original attempts. Preserve unmatched work for reconciliation.
