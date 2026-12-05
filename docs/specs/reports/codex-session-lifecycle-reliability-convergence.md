# Convergence Report — Codex session lifecycle reliability

## Cross-model review: codex-cli:gpt-5.5

The external Codex reviewer ran on every changed review body. Its final pass returned `MINOR ISSUES`; recurring complexity/readability concerns were recorded as precision and known validation risks, while no final delta-level safety defect remained.

## ELI10 Overview

The incidents that look like “Codex stalled” are several different states: a protected Codex helper, a real user command, text still in the composer, a message consumed by Codex, a normally completed turn, or a dead session. The design gives each state its own evidence and owner instead of treating a successful key send as recovery.

The live repair has three layers: prevent the watchdog from killing proven Codex infrastructure; journal and verify every inbound/key effect across crashes; and keep optional scoped refresh/replay behind deterministic fences, Tier-1 veto supervision, and a separate maturation gate. Multi-machine transfer preserves live delivery state and exactly-one ownership.

## Original vs Converged

The original proposal protected `codex-code-mode-host` and added a delivery marker. Review expanded only where material failure evidence required it: descendant-process inspection, orthogonal composer/transcript states, durable dispatch and key-attempt journals, no-blind-resend reconciliation, single physical-effect locking, FIFO sequencing, scoped refresh rather than server restart, authenticated transfer, source-loss fencing, bounded storage, and explicit fleet rollout gates.

The final user-authorized delta closed the last half-commit window: normal tracked sends now persist `prepared → dispatch-armed → dispatch-started → dispatched|failed|effect-unknown`, and keypress rungs use the same discipline. Cross-platform lock providers and restart-time activation make that invariant fleet-safe.

## Iteration Summary

- Rounds 1–8 surfaced and closed architectural findings across security, scalability, adversarial, integration, decision-completeness, and lessons/foundation perspectives.
- Round 9 closed recovery journal half-commits and ownership/effect fencing.
- Round 10 found one remaining normal-dispatch half-commit window.
- The operator authorized an additional convergence pass with the 80/20 rule applied fractally.
- Delta pass 1 closed normal dispatch but found two direct leaves: key-attempt crash accounting and Windows physical locking.
- Delta pass 2: all three internal lenses reported `DESIGN count: 0`; constitutional gate checked 90/90 standards with zero findings.
- Standards-Conformance Gate ran every changed round; final result: 90 checked, 0 flags, not degraded.
- External review ran through `codex-cli:gpt-5.5`; final result: minor precision/complexity notes only.

## Fractal 80/20 Disposition

Each subsystem converged when its load-bearing core had one authority, explicit evidence/state, bounded work/storage, crash/partition behavior, and decision-boundary tests. A design finding reopened only that subsystem and direct dependents. Precision/readability findings remained documented but did not recursively reopen clean transfer, crypto, rollout, or continuation branches.

## Final Design Assurance

- Security/integration: clean.
- Scalability/decision completeness: clean; no hidden user decision.
- Adversarial/lessons/foundation: clean after tracked-send delta.
- Cross-platform delta: clean for macOS/Linux `flock` and Windows `LockFileEx` provider contract.
- Open questions: none. Residual operational risks are explicitly listed in the spec with fail-closed/fail-toward-delivery handling.

## Approval

Justin approved the autonomous workstream and explicitly authorized convergence beyond the ten-round cap on 2026-08-28, conditional on fractal 80/20 convergence. The final two delta checks applied that condition and returned zero DESIGN findings.

## December 4 amendment for the pending-inject store

related-work-review-sha256: 9467e9466fa623fced4bae24c1b6c1c6892e968f50703fd945a173fec58992e7

### ELI10 overview

The server now checks the one session where it is about to type a recovery briefing. It saves the thousands of other file reads for operations that actually need those files. When delivery safety records need checking after a folder change, the server compares file details and reads the contents of records whose proof changed.

### Iteration summary and disposition

- The first source reviews identified the raw open of a possible nonregular path and an interleaving that let the projector advance a directory revision past an external edit. The final source opens the one canonical path with nonblocking and no-follow flags, verifies a regular file, and retains the earlier directory revision.
- The next reviews found the same interleaving during ordinary record and clear operations. Their shortcut was removed. Fixtures cover both ordinary mutations and an external replacement in the middle of a repair.
- The external pass requested a supported writer contract for cached tombstone paths. Reserved filenames now use atomic replacement. Internal security, integration and lessons reviews then identified ASCII case aliases on case-insensitive filesystems. Final R5 folds only the reserved-name predicate and exercises both spellings, with physical alias repair when the test filesystem shares the name.
- The final six internal lenses found no remaining design concern in the supported writer scope. Throughput independently rehashed the source patch and reproduced runtime/test tree `43d1c59241efa08ebd4095c5e61c7deccb837345`. The final independent Codex CLI pass used `gpt-6.2-astra` and saw the exact patch. It returned precision observations about remaining metadata work, inherited timestamp resolution and the scope of the related-work inventory. Gemini was installed without an active OAuth session for the agent.
- The first Standards-Conformance Gate request timed out. Subsequent amendment-only calls ran and returned advisory findings. The standalone draft explains startup delivery, tombstone suppression and the downgrade floor. The final check retained one advisory concern about equal directory timestamps. The new spec states the inherited cache boundary and the complete supported writer path. A directory timestamp is not a transaction identifier. Creating a new writer-maintained version or changing rollback authorization is outside the correction.
- The compaction lookup fixture verifies the canonical path and zero directory listings, and the ready-pane integration verifies the pending user message gets priority. The lifecycle fixture reconstructs production dependency wiring and exercises real disk and restart behavior. Those tests are narrower than a live Studio serving proof.

### Original vs amended decision points

The original check answered a one-session question by listing the full store. The canonical lookup now produces a competing-inject signal only for an exact, valid record that remains replayable. The existing pane-readiness gate still controls the act. The projector retains positive evidence only after same-descriptor readback, and uses filesystem metadata to decide when to inspect it again. The ledger still supplies eligibility and the downgrade floor.

### Proportion

The change has one targeted readiness signal and one filesystem cache refinement. Review iterations separated runtime findings from documentation precision. The additional case-alias tests cover a common filesystem policy, while the existing storage format and startup recovery path remain usable.

### Left behind

The compatibility directory can still require one synchronous metadata call per eligible tombstone after churn. The Mini benchmark measures that synthetic pass separately. Live stalls still have multiple candidate paths. The filesystem timestamp assumption and existing last-write precedence for deliberate reserved-name collisions are documented. Startup pruning still uses the existing age rule.

### Convergence verdict for the amendment

The exact R5 source addresses the material findings within the existing writer and rollback authority. The published specification is bound to the review digest above. Focused Mini verification, measured metadata cost, and the normal protected publication checks have their own receipts.

The last mechanical validation added explicit justification bases to the inherited decision rows and the existing release-ladder declaration. The final Codex CLI review of this exact digest and the unchanged R5 patch found precision issues only. Echo approved the focused amendment on December 4 after reviewing this report and Throughput’s exact source concurrence.
