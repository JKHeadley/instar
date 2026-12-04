# Side-Effects Review — Preserve Current Pairing Authority

**Slug:** paired-agent-recovery
**Author:** Echo
**Change class:**
Change class: correction — corrects: observed: unreadable trust can become empty writable authority, with stale credential decisions and misleading empty-fleet guidance — surface: existing trust manager, inbound refusal, pairing status and recovery instructions

## Summary of the change

Tier2 meets the exported-error classifier floor. The correction replaces catch-all empty trust fallback with explicit no-follow absence checks, validated structural reads and quarantine. Exact last-validated/written bytes guard current map exposure and deferred replacement; only explicit reload adopts changed records. Current credential eligibility requires an acceptable peer-bound Ed25519 pin, current verification/trust and no active pause. HTTP/MCP distinguish unavailable from empty; fleet invitation guidance requires complete fresh empty responses. A shared instruction requires provenance and current grants/revocations before repair. Bootstrap cleans up its heartbeat on failed initialization; standing/inbound paths return typed refusal instead of permitting unknown authority.

No new authority store, restore/reset ceremony, transport, flag, owner-approval engine, configuration migration or phone-flow redesign is added. Identity security admission and full shared verification remain required. The patch does not establish the historical cause of lost pairings or restore erased grants. Earlier external SERIOUS ISSUES results remain disclosed in the convergence/adjudication reports. Review expanded after inherited defects were independently distinguished from defects introduced by the correction; it is not represented as a clean first pass or as eight newly introduced bugs.

## Decision-point inventory

- Stored authority admission: distinguish actual profile/audit absence from dangling links, lookup errors and malformed data.
- Current map access and saves: refuse changed/unmeasurable backing state before visible sanctioned authority or callbacks and before replacement.
- Credential eligibility: decide from current fingerprint/key/source/state/level and active pause, never a retained object or two absent pins.
- Inbound/standing use: return explicit refusal when trust becomes unavailable; unrelated errors preserve their behavior.
- Pairing status: genuine local empty results and complete fresh empty fleet results can offer the existing invitation; incomplete reads cannot.
- Owner approval, encrypted-channel checks and final security release admission retain their existing authorities.

## 1. Over-block

Unexpected backing bytes, even structurally valid external edits, make the manager unavailable until explicit reload. This is intentional under the accepted single-writer contract: silently adopting or overwriting unknown current decisions is unsafe. Initial creation remains usable when both disk entries are genuinely absent, independently of tentative in-memory profiles. Legitimate dirty memory and schema backfill do not cause mismatch because the baseline is raw disk bytes, not serialized memory.

Legacy profiles remain readable, including arbitrary operation strings and missing optional metadata. Missing or invalid credential identity proof and an active pause cannot grant eligibility. Real unchanged verified peers, owner-approved SAS/invite pairing and ordinary encrypted-channel controls must remain usable. Positive test fixtures use real acceptable bound keys, while missing/unbound/weak-pin negatives still refuse. The stale-manager test now requires explicit unavailability before reload and retains its trusted-after-reload positive control; this semantic change requires independent review.

## 2. Under-block

The parser proves structural usability, not replacement provenance, peer-key continuity or revocation freshness. Authentic repair is an existing authority process; a valid backup alone is insufficient. Returned raw mutable objects are not revocable capabilities outside manager decisions. No historical permission is reconstructed from names or screenshots.

No cross-process compare-and-swap is added for a writer racing between validation and replacement. Existing atomic-write/audit error handling does not supply a general durable-revocation guarantee. In particular, an atomic-write failure after a successful backing check retains inherited failure semantics; do not claim all in-memory authority is durably persisted. These are explicit limits, not silent successes.

Persisted via masking a Finish pause and the fingerprint allowed-operation list omitting explicit blocks are assigned separate High defects. They are not fixed or accepted here. Identity ruled their scope; the reviewer must still report candidate worsening or dependency. Echo owns the separate change, Identity reviews, and estimates/review-ready scheduling are due with Thursday10:00Pacific status. Its spec starts after this candidate freezes for final review and its upload follows this upload, without waiting for release. <!-- tracked: Chief0648d2ef separate trust-defect assignment -->

## 3. Level-of-abstraction fit

The authority reader and guarded map accessor are the structural choke point for current reads and mutations, including future manager methods. A raw-byte baseline avoids adopting disk state from a getter/save or confusing authorized dirty memory with external changes. Save rechecks outside the inherited catch-all before replacement. No parallel policy framework or generic persistence abstraction is created. The adjacent invite-store reader deliberately starts empty after moving malformed JSON aside, so its contract is unsuitable for authority preservation. Shared status and repair strings avoid inconsistent instructions.

## 4. Signal vs authority compliance

This applies the existing signal-vs-authority principle in docs/signal-vs-authority.md. Explicit file errors, no-follow path presence, closed structural schema, byte inequality and current cryptographic identity/pause conditions are structural authority invariants. They do not use a brittle behavioral heuristic to infer intent or decide between competing semantic signals. Degradation reporting is observability, not a new grant authority. Authentic repair/revocation judgment, pairing approval and Identity release admission remain with their existing principals.

## 4b. Judgment-point check

No new age limit, peer-count threshold or arbitrary confidence score gates authority. Each deterministic decision has a closed domain or an irreversible evidence-loss consequence in the spec. Cache freshness uses the existing pool contract and its explicit stale marker; unknown peers outside the resolver are not claimed measured. The two separately tracked policy defects remain explicit security-scope decisions rather than hidden static exceptions.

## 5. Interactions

- Raw backing checks precede map exposure and save, so ordinary reads may also detect corruption before a timer does. Quarantine is latched before the reporter runs.
- Explicit mutation failures escape before trust-change/replication callbacks. Timer and shutdown paths safely consume only the typed quarantine error, then stop or clear their pending flush as designed.
- The entire inbound trust-dependent evaluation catches the typed error, including later reads/interaction recording; unrelated exceptions still propagate. The real bootstrap listener's failure boundary remains.
- Synchronous byte reads add hot-path work at several map accesses. No stat-only cache weakens equality. Focused runtime and lifecycle timings are recorded; no universal performance or huge-store guarantee is asserted.
- Successful explicit validated reload replaces the map and baseline before use resumes. Current peer/key/source/state/level and pause determine credential eligibility; old snapshots cannot revive omitted or downgraded authority.
- Existing replication retains its local-authority/revocation contracts and cannot mutate through quarantine. Watch/off behavior remains configured observation rather than newly enforced policy.
- Empty-fleet guidance is withheld for failed, offline, stale or incomplete queried peers; normal fresh complete empty behavior remains. Existing short-TTL cache semantics are unchanged.

## 6. External surfaces

Existing HTTP pairing-list quarantine returns503 with the stable unavailable code, and MCP status returns an error. Error guidance asks for preservation, provenance and current-authority verification before reload, without quoting damaged file contents. Ordinary inbound/standing refusal is explicit; credentials require current bound pins and no active pause. Empty readable results offer existing owner-approved invitation actions, not a new self-approval or reset. No endpoint, token, backup format or public grant is introduced.

## 6b. Operator-surface quality

The plain-language overview, release fragment and awareness explain what the repair does, what remains unavailable and how authentic repair differs from readable-empty invitation. They do not ask the operator to edit JSON or use raw keys. The re-pair card follows upload and a verified appropriate code version; no10:30forecast or restored-pair claim is made. Wren's first-phone journey remains with its established One Decision Card/mobile owner rather than being falsely claimed repaired here.

## 7. Multi-machine posture

Existing trust authority is machine-local because it is bound to that machine's identity/handshake (physical-credential-locality). Existing gated public verification-result replication and fleet aggregation remain; no credential-gating store is newly copied. Fresh/complete fleet instruction logic prevents unavailable peers from being reported as empty. Recovery and reset authority cannot be inferred from a replica or old record. No migration/configuration default or one-machine-only new state is introduced. Awareness reaches existing installations through its existing automatic registry/update delivery.

## 8. Rollback cost

A source revert removes this correction without a new data migration. It restores dangerous fallback behavior, so reverting is not a repair for damaged records. Preserve unknown bytes and never restore old permission grants over current authority as a rollback shortcut. A valid authenticated repair plus explicit reload restores use. The original path still needs normal release/review gates; do not bypass them for rollback.

## Constitutional findings and independent scope

Existing Verify the State, Not Its Symbol, Know Your Principal, Observability, decision-data preservation, Bug-Fix Evidence Bar and Side-Effects Review Gate cover these corrections. No constitutional or protected-list amendment is proposed. Identity independently ruled that pin binding, active credential pause, fresh/complete fleet guidance and pre-reload save preservation belong here, in addition to the introduced typed-refusal/repair-instruction fixes. Separate High defects retain assigned ownership. Worker approval is not security-side admission.

## Verification and review evidence

Historical booked Laptop runs passed171, then176,182 and220focused tests on their recorded earlier trees. They do not certify the expanded final scope. The first RED of the final accepted scope ran on M5 tree744bcee8: unit7new failures/25passes; integration3new failures/6passes. Each failure matched the intended pin/pause, pre-save or incomplete-fleet assertion. No old control failed in that RED.

Historical M5 verification: a3e1d506, cbcca801, c8c2847e and2ca9bd60 used explicit-reload and real bound-key fixture corrections without weakening negative assertions. The composite391passes/15files and typecheck belong only to those named earlier trees and their then-current blobs. Those receipts were superseded for current runtime evidence by the exact4ea937d7 run below. They are not a current typecheck or full-suite pass.

The fresh independent adjudicator concurred with runtime and reviewed test semantics on cbcca801, pending complete GREEN and aligned final documentation. The final external ran on2b918f25 and returned SERIOUS. Its three findings were independently attributed and corrected under Identity27536d27. No fifth external round is authorized; final Identity admission, exact-tree evidence and normal release gates remain.

No full shared-suite pass, unconditional release clearance, commit, push, deployment, recovered pairing or production observation is claimed. Identity61b9d7ff conditionally admits release processing; final exact packet concurrence and booked typecheck/normal gates remain. The full shared test line and safe merge remain mandatory after authorized upload. Commit and push attempts remain zero. Tier2, current trace, final exact-tree concurrence, slot precheck and Studio Turns' GO are required before a commit/push is attempted.

## Three-Finding Narrow Correction, December3

Identity27536d27 authorizes implementation, not release. Only regular profile files are supported: live links that formerly loaded now refuse, preserving link and target. Duplicate case-normalized nonempty fingerprints refuse without picking a winning grant; unique old name-keyed and absent-fingerprint profiles remain readable, with absent binding credential-ineligible. Credential lookup rethrows typed quarantine to the existing translator without changing other fail-closed exceptions. No new store, recovery grant, cross-writer guarantee or Finish-pause enforcement claim. Added tests cover valid controls and each refusal. RED8c74d8ed reproduced11intended failures with51controls green. ExactGREEN4ea937d7 passed405tests/15wholefiles (362unit28integration15lifecycle), all6batchesexit0. Current typecheck remains pending Studio. The existing synchronous-read overhead remains; descriptor checks replace path reads without adding a second read per boundary.

Platform boundary: a runtime without a nonzero O_NOFOLLOW flag refuses this store rather than silently treating an absent flag as zero and following links. This is an explicit availability limitation; supported-platform verification is required before release. No path-only check is substituted for descriptor-backed no-follow semantics.

Independent source/test reviewer CONCURred exact4ea937d7. Supported Windows agent hosting is Linux underWSL2, not nativeWindowsNode, per docs/runbooks/windows-wsl2-agent-host.md and GUIDED-SETUP-SPEC. Final documentation-only changes may reuse the runtime receipt only after proving no runtime/test/fixture/config/executable delta, under Identity99e70d02 and Studio07795966.

Identity61b9d7ff admits tested runtime and the docs-only packet for normal release processing, conditional on final exact packet concurrence, booked typecheck and normal gates. This does not authorize an unbooked commit/push or direct merge. The spec approval names Identity; no worker self-approval is substituted.


## Second-pass review

**Reviewer:** /root/pairing_exact_tree_review, with trust-source adjudication by /root/pairing_external_security_adjudication.

The independent reviews concurred with the unchanged trust-source corrections, exact packet and the two integration-fixture correction semantics. The latest canonical red remains visible: two integration failures, E2E zero failures and unit stopped early with incomplete counters. The MCP fixture must prove unavailable-before-explicit-reload rather than cached authority; the causal-reply fixture retains every authorization/delivery assertion with the existing bounded policy-test worker budget. Exact follow-up concurrence and booked execution remain required before publishing. A current full-PR trace binds this artifact hash and covers the audit, source and tests; older stale hashes are not substituted for current evidence.


## December 4 Publication Continuation

Earlier statements above describing zero publication attempts and pending typecheck are historical snapshots. Published head `6b9de03dfca36be7b08585d429ae620b10e7a0b5` exists on PR #4226. Studio no-emit typechecking and its normal publication hooks passed. The complete verification remains red: two integration failures, a completed lifecycle lane with zero failures, and an incomplete unit lane stopped early.

Reviewer session `/root/pairing_exact_tree_review` concurred with the two fixture corrections at exact tree `ba371b295783441ae20003691445b0fa906dd390`; both whole integration files subsequently passed 11 tests with zero failures on the Mini. Those corrections change the stale cached-authority assertion and a bounded policy-test persistence budget; trust runtime and credential authority remain unchanged. The December 4 documentation refresh names the actual reviewer and whole-file evidence, preserves partial red, and replaces the person's name in the earlier report with a role label. No new runtime, migration, external operation or authority surface is introduced by that refresh.

Fresh independent review, trace/artifact binding, current-main merge proof, separate coordinator admission for precheck and commit, reviewed remote publication, and complete exact-new-head verification are still required. No merge, deployment, recovered historical pairing, or successful production reconnection is claimed.
