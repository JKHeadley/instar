# Convergence Report — Local Verify: take an accepted ordinary PR back from a peer that went silent

## Cross-model review: codex-cli:gpt-6.3-astra

A real GPT-tier review ran through the agent's own Codex CLI (read-only) in rounds 3 and 4. In round 1 the Codex call stalled waiting for input and returned nothing; that is recorded, not counted. Round 3 found six design-class issues, all fixed. Round 4 found none.

## ELI10 Overview

The test line has one machine in charge (the coordinator) and helper machines (peers). A peer that accepts an ordinary change tests it and reports back. If the peer goes quiet, the coordinator used to keep waiting for up to an hour before testing that change anywhere else.

Most of the time that wait is on purpose: ordinary changes are reserved for the M5, and the coordinator keeps itself free for checks of main. This change does nothing then. It matters only in "travel fallback", after the coordinator's agent has switched the reservation off because the M5 went quiet. From then on, a change the M5 had already accepted is taken back once the M5 has failed every check for 10 minutes, and the coordinator tests it itself.

The coordinator saves "this change is mine now" before it tells the peer to stop. If the peer was alive but unreachable, both may test the same change for a while; that costs machine time only, because the peer's answer is never read and only the coordinator lands changes.

## Original vs Converged

- **Who switches, and on what signal.** The first draft promised a test "within about 10 minutes" without saying that today's setting keeps the rule off. The converged spec says plainly that the rule runs only in travel fallback, that switching is the coordinator agent's step (Ladder Operations), and that the signal prompting it here is the peer breaker alert after about three failed checks. The installed guidance names a different alert, which stays quiet while the peer holds a change; fixing that guidance is tracked (CMT-5429).
- **A finished answer is never treated as silence.** In the first code, a finished answer whose open-PR check could not be read skipped the reset of the silence count, so a finished result could be thrown away. Any real answer (and the accept) now resets the count.
- **A broken save never makes things worse than before.** In the first code, a failed save returned early every minute and skipped the existing one-hour rule, so an unwritable queue could hold the change indefinitely. Now the existing rules still apply; the spec scopes its "save first" promise to the take-back's own action.
- **The 10 minutes is called what it is:** a judgment default with a stated cost, not an outside constraint.
- **The leftover peer run is tracked, not deferred:** re-sending the stop message is CMT-5427.
- **The duplicate-work claim was corrected:** taking back earlier can make the overlap longer; it gives a verdict about 50 minutes sooner and removes the second-peer case.
- **Small code clean-ups:** the silence entry is removed on every dispatch refusal; an unsaved take-back is logged once per silence run.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|-----------|-----------------------|-----------------|-------------|--------------|
| 1 | decisions+lessons (3), security+adversarial (1); integration+scalability (0); Codex did not run (hung waiting for input) | 4 (+1 code fix from a precision note) | 17 precision, most folded in | Scope and trigger, other peers' reason, 10-min label, Left behind + CMT-5427; code: silence reset on every answer, failed save falls through |
| 2 | decisions+lessons (1), security+integration (1) | 2 | 8 precision, most folded in | Breaker signal named + CMT-5429; save-first wording scoped; code: leak closed, audit once |
| 3 | Codex (6: restore-time save exception, failed-save recovery, pre-accept poll, lease, duplicate-work and breaker wording); all-lens reviewer (1 minor: the breaker note) | 7 | 3 | Code: no take-back while the queue restores; wording corrected; CMT-5429 widened to the breaker note |
| 4 | (converged) all-lens reviewer 0, Codex 0 | 0 | 8 precision, the quick ones folded in | wording only |

Standards-Conformance Gate:
- Round 1: ran (5 flags: Judgment Within Floors x3 on 10 min, 2 x pollMs and attempts; No Unbounded Loops on the failed-save retry; No Deferrals on the re-sent cancel).
- Round 2: ran twice on the same text. Run 1: 8 flags. Run 2: 8 flags. Both covered Structure beats Willpower (the travel-fallback switch depends on guidance), Judgment Within Floors x3, No Unbounded Loops, Bounded Blast Radius (peer-busy leak), No Deferrals (leak), and Claims Carry Their Evidence (the overlap claim).
- Round 3: ran twice. Run 1: 4 flags (Judgment Within Floors x3, No Unbounded Loops). Run 2: 6 flags (the same 4, plus No Manual Work on the travel-fallback switch, and Recall Over Our Own Material on keyword-based related-work search).
- Round 4: ran twice. Run 1: 8 flags (Judgment Within Floors x4, the fourth on the one-shot cancel; No Unbounded Loops; Verify the State on the breaker-accounting sentence, since corrected; Recall Over Our Own Material; Observability). Run 2: 6 flags (the same, without the fourth Judgment Within Floors and Observability).
- None of these runs failed to check. The repeated Judgment Within Floors and No Unbounded Loops flags are answered in the Fixed limits table and Left behind; the reviewers, who hold the authority, accepted each one.

Internal reviewer model: claude-opus-5-5 (subagents on the session model), every round.

## Proportion

Tier 2. The code change is about 50 lines in LocalVerifyService.ts plus 13 tests. The spec is about 280 lines. Rounds used: 4 of 6.

## Left behind

- Re-sent cancel on the first answer for a taken-back attempt: CMT-5427 (Small Failures, 22 Dec 2026 20:00 PT).
- Reservation guidance should name the peer breaker signal: CMT-5429 (Small Failures, 22 Dec 2026 20:00 PT).
- The failed-save retry keeps the poll cadence with no backoff. Accepted: one queue write a minute, ending at the run bound, audited once per silence run, each failed write already audited.
- No measured M5 restart length to check the 10-minute default against.
- The conformance gate repeats Judgment Within Floors on the 10 minutes, the 2 x pollMs gap and the spent attempts. Answered in the Fixed limits table: each limit's cost is one duplicate run at most, the setting is the arbiter, and the reviewers accepted each one as a judgment default.
- A test that failed polls made while the marker is still `sending` do not count (needs a slow-run harness).
- The travel-fallback switch is an agent step prompted by a signal, not automatic (No Manual Work flag). Automating it would change the reservation design from #4806; CMT-5429 first fixes the texts that should prompt it.
- No metric yet for time saved or duplicate run time per take-back (Observability flag). The audit lines carry the times needed (`peer-dispatch-accepted`, `peer-attempt-abandoned` with reason `ordinary-peer-silent`, the local run's record).
- Durability is an atomic rename without fsync, the same as every queue write today.
- Precision wording items from rounds 1 and 2 not worth a round, for example the order sentence in the parent spec and the wrong-slot wording; most were folded in.

## Convergence verdict

Converged at round 4. The final round, an all-lens reviewer plus Codex, found nothing that changes what gets built. The items above are left behind, two of them as tracked commitments. The spec is ready to approve and build. Ladder Operations reviews it before issue (Tier 2).

## Full Findings Catalog

- **R1 decisions+lessons:**
  - D1: the rule never fires under today's setting. Resolved: scope stated, trigger and owner named.
  - D2: other peers left out with no reason. Resolved: the reason is recorded.
  - D3: the 10 minutes was labelled external-constraint. Resolved: relabelled as a judgment default.
  - D6: no Left behind section. Resolved: added, with CMT-5427.
  - P4, P5, P7, P8: precision. Folded in. P7, the failed-save return, also led to a code fix.
- **R1 security+adversarial:**
  - D1: a done answer with an unreadable open-PR check skipped the silence reset. Resolved: code, plus a test.
  - P2 to P7: precision. Folded in.
- **R1 integration+scalability:** P1 to P6, precision. Folded in: client timeout, `sending` exclusion, audit lines in the posture, change class, the leak, indentation.
- **R2 decisions+lessons:**
  - D1: wrong trigger alert. Resolved: the breaker signal is named, plus CMT-5429.
  - P2 to P5: folded in.
- **R2 security+integration:**
  - D1: the save-first claims were broader than the code once a failed save falls through. Resolved: scoped to the take-back's own action.
  - P2 to P5: folded in. The test now ends at 62 minutes.
- **R3 Codex:**
  - D1: restore-time deferred write. Resolved: `!this.restoring` guard.
  - D2: failed-save recovery can import a retained result. Resolved: stated as today's behaviour.
  - D3: pre-accept in-flight poll. Resolved: stated, at most one poll.
  - D4: lease overclaim. Resolved: scoped.
  - D5: attempt budget per entry. Resolved: stated.
  - D6: breaker accounting. Resolved: `unknown` is separated.
- **R3 all-lens:**
  - D (minor): the breaker note is misleading. Resolved: CMT-5429 widened, in the spec text.
  - Nit: eleven polls. Folded in.
  - Test gap: audit once. The test now asserts exactly one.
- **R4 all-lens:** 0 design. M1: restore guard untested, stated in Tests. M2: breaker timing wording, folded in. M3: plain-version answer wording, folded in.
- **R4 Codex:** 0 design. Five precision points; the lease, duplicate-work, breaker, timing and `sending` wording are folded in.

related-work-review-sha256: f5ba41fa44b47dce405cea4ac981784b32b9773a2528687348b2bf330cbf6f83

## Edits after convergence (19 Dec 2026)

Two one-line edits, neither a design change: the ladder line now reads in Ladder Operations' wording ("not applicable: this adds no new flag ..."), because the coverage test needs a real ladder id or a not-applicable reason; and the owner line in the Maturation plan no longer names an internal conversation number. The related-work review digest above is recomputed for the edited body.
