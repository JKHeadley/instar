# Convergence report: Local Verify per-peer lane deadlines and a processor-use busy reading

**Spec:** docs/specs/local-verify-per-peer-lane-limit.md (CMT-2085) · **Rounds:** 3 · **Result:** converged at round 3 (zero material findings).

## What this is, plainly
The Laptop can't count as a test machine for two reasons. Its run is killed by time limits that were set for the Studio, and the coordinator reads it as busy from a load figure that disk waits inflate. This design does two things. Each peer gets its own bounded scale on the hang limits, between 1 and 2, signed into the run request and recorded in the result. Verify offers read the machine's own processor-idle figure, the lowest of its last three samples. What counts as a pass does not change.

## Iteration summary
- **Round 1** (one independent reader: security, adversarial, integration and decision lenses): Changes needed, with 11 material findings. The 60-minute run bound and the backstop were not scaled. The strict request parser meant the mixed-version claim was false. The scale had no carriers through the queue, the run input, the peer state and the marker. The restart hold was unscaled. The local scale had no ceiling. D2 changed placement fleet-wide. The pending charge was off by a factor of `cores`. Placement was decided by a single 15-second sample. The threshold had no route into `heavyFit`. Awareness and config were missing. All 11 were folded into revision 2.
- **Round 2** (fresh independent reader): Changes needed, with 3 material findings. N1: the clamp rule made the budget shrink above a scale of about 2.03. N2: the coordinator restart hold stayed at 61 minutes, a repeat of the PR 3198 loss. N3: several run-bound and backstop reads were unnamed, and arbitration had no carrier. All were folded into revision 3. The range is now [1, 2] and linear. Each attempt gets its own `holdUntil` in the hold file. Every read is routed, with a grep test. Arbitration always runs at scale 1.
- **Round 3** (fresh confirming reader): Converged, with 5 minors, all folded: the `heavyFit` argument order, a scale-free lifeline cap, the audit-hold reads routed, the peer-side 3-hour hold named as a residual, and scaled peers excluded from arbitration.
- **Owner read** (Throughput, the verifier owner; 5e8701ff): revision 3 accepted. Two asks, both folded: main verifies are never offered to a peer with a scale above 1, and the ELI16 says a scale changes only the stall limit, never which tests run or what counts as a pass.
- **Standards-Conformance Gate:** ran in round 1, 0 flags (scratchpad scg-r1.json). It was not re-run on revisions 2 and 3.
- **Cross-model (codex, on the Studio through Studio Turns, 13:47-13:49, main 65626f44d6):** 6 material findings, all folded into revision 5.
  - Findings 1 to 3 (restart holds ending before a still-eligible run; waits, preflight and kill grace past the 300-minute backstop; the receipt deadline measured from dispatch): a scaled attempt never works through a restart, so its scaled run bound (120 min) is its single deadline. The holds are that bound plus 5 minutes of import grace, capped at 125 minutes. A signed done result gets 5 minutes of receipt grace from first observation, persisted.
  - Finding 4 (scale 1 enforced only by the sender): the peer refuses a non-1 scale for main and arbitration, the arbitration import checks scale 1, and an expired arbitration sends cancel.
  - Finding 5 (an echoed scale is not proof): the record carries the limits the child actually used, and import compares them with the coordinator's own derivation.
  - Finding 6 (stale fit at dispatch): fit is re-run with current pending work just before the reservation.
  - A fresh internal confirming round runs on revision 5.

## Experience fit
The person's outcome is the Laptop counting toward 120 merges a day. Three things in this design can still stop the Laptop from counting:
- the Laptop's own row reading `saturated`, which refuses before D2 is read;
- per-test timeouts, which are not scaled;
- the peer-side 3-hour restart hold when `peerWorksThroughRestart` is on.

The trial reads each of these and reports it.

## Decisions frontloaded
The following were settled before the build: scale rather than per-peer constants; a linear range of [1, 2]; no local scale; the CPU-first rule scoped to the Local Verify seam; a windowed idle reading (minimum of 3); the range bounds; mixed verifier versions refused; arbitration at scale 1; the rollout order (coordinator lifeline on new code first); main verifies only on unscaled peers.

## Post-convergence clarification (13:50 PT)
The Chief (3af83abb) asked that the busy reading compose with Pipeline Strategy's `takesWorkWhenBusy` rather than become a parallel mechanism. Section D2b states the order of the checks and one audit row shape, and names Pipeline Strategy as the checker of the build PR for exactly that. This places the existing design next to Pipeline's change; it adds no new decision point.

## Rounds 4 and 5 (after the codex read)
- **Round 4** was the codex read from 13:47 to 13:49. Its 6 material findings were folded into revision 5.
- **Round 5** was a fresh internal confirming read. It found codex findings 1 to 5 resolved, and finding 6 partly resolved. It raised 3 new material findings, all folded into revision 6:
  - **M1:** a scaled peer is offered nothing while the coordinator's restart pause is on. Without this, a scaled run would either be thrown away on every update or starve the restart.
  - **M2:** the reserve-time re-check re-runs the whole fit decision for that one peer, opt-in included, and refuses `main` for a busy-admitted peer. Without this, Pipeline's opt-in would be cancelled.
  - **M3:** a saturated or impaired row reports its own reason, `machine-saturated`, so no busy override can reach it.
- **Round 5 minors**, all folded:
  - the run-bound wording now matches what each side measures from;
  - a scaled attempt never enters the progress judge;
  - the receipt deadline formula now holds an early result until the run bound;
  - the hold is the bound plus 5 minutes plus one poll interval (126 min);
  - the import check runs after the signature check, the run itself writes its limits, and synthetic records carry them;
  - the hold audit stores the per-attempt hold;
  - `skipped-at-reserve` is added to the audit's decision values.
- **Round 6** is the final confirming read, at the Tier 2 cap.

## Round 6 (final, the Tier 2 cap): Converged
This was a fresh confirming read. All three round-5 material findings are resolved, checked against the source line by line. No new material findings. Six minors, all folded:
- the judge test line;
- the poll interval in the drift test and the decision table (126 min);
- both seam-only reasons pinned in the fleet-caller test;
- one writer for `effectiveLimits` (the orchestrator);
- an early per-peer pause check after the status read, so no GitHub read is wasted;
- bookkeeping: iterations 6, decisions renumbered, and the pause rule added to the ELI16.

Converged at round 6.
