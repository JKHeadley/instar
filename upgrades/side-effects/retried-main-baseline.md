# Review of the two-run main baseline fallback

**Reviewer:** Identity and Security Levels, non-author, CONCUR on 711c875d at 08:57 PT after verifying the completion fence and paused-read fixture.
**Change class:** capability — ladder: not applicable: opt-in evaluation is internal to Local Verify

The existing independent-main baseline remains authoritative. This change feeds it complete lane inventory and failed-file evidence collected by the local run child. A retry-bearing success only becomes a fallback after a distinct matching run, exact protected-main read, successful health write, and lease and generation rechecks. The existing five-credit and age limits apply.

- Over-block. Incomplete inventory or failed-file evidence, unknown installed version, an unavailable protected read and overlap with an unexpired observed file all refuse fallback. A flaky first pass can cost one confirmation per observed head, even when the next run cannot establish a baseline.
- Under-block. Two disjoint full results reduce repeat-failure risk without eliminating nondeterminism. Both observations seed the repeat ledger, and the ordinary limits and exact-tree proof still apply to individual credit.
- Authority. Run results are evidence. The coordinator is the authority for the head, lease, budget and result eligibility. See docs/signal-vs-authority.md.
- Interactions. A clean local result retains its normal behavior. A fallback cannot become a reusable startup receipt, create a full-evidence anchor, or refresh its budget from one retried run. Retained but unrestorable retry rows may veto a fallback without authorizing one.
- Observability. The audit names a queued confirmation and a successfully established fallback. It records the coverage hash and exact head. It adds no API or peer protocol field.
- Multi-machine behavior. Only a run local to the holder supplies this evidence. The pair and fallback budget are process-local. Restart and lease change require fresh qualifying evidence.
- Rollback. Revert the change and restart through the normal verifier install process. No saved schema needs a migration. Ordinary history rows remain readable.

Mini screen 747 on 711c875d passed every selected file, TypeScript and lint. The screen covered the service, orchestrator, HTTP routes and lifecycle suites.

## Seen before

Searched: Git history on the Group C base for retry history and independent main baselines.
Found: #4602 persists the retry history across restarts.
Differs: this change uses two qualifying local runs to establish an in-memory baseline and retains the retry history as evidence.
