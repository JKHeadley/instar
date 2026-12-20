# Queue pace fleet rung: review round 1 record (2026-12-18)

Spec: `docs/specs/queuepace-fleet.md` as of round 1 (related-work digest
`e3cc0a60eb2646b2f0dcfec58f16c71899ade3906d5219f44e45da2ba854d68f`). Round 1 is not converged: it
had design findings. This record keeps the findings and what was done about each, for the
convergence report when convergence completes.

## Inputs

- **Standards-Conformance Gate:** ran, checked (111 standards, 12,812 of 12,812 characters judged),
  fit `fit` against Close the Loop, 6 possible-violation flags. The flags were Judgment Within
  Floors (inherited bars), Verify the State Not Its Symbol (twice: maturation.fix rows, rollback flip),
  Always a Multi-Machine Entity (switch posture), Recall by Meaning (keyword-only related-work scan),
  and Live-User-Channel Proof (Pace card not rendered). One run only.
- **Cross-model:** codex-cli gpt-6.3-astra degraded (timeout); clean-door claude-code
  claude-fable-5 degraded (timeout). Both ran on the default per-family budget. Gemini was not
  signed in. External review is still owed for the next round.
- **Internal reviewers:** security, scalability, adversarial, integration, decision-completeness,
  lessons-aware (Claude subagents on the session model, read-only, no tests run).

## Findings and dispositions

| reviewer | class | finding | disposition |
|---|---|---|---|
| integration, decision-completeness, lessons-aware, adversarial, security, gate | DESIGN | Persisting `queuePace.enabled: true` through add-missing defaults makes a back-out flip unable to tell a migrated `true` from an operator's choice | Fixed: no config default is saved; the resolver carries "on"; the ladder entry carries `shippedOn`; back-out is a plain code revert |
| lessons-aware, adversarial, scalability | DESIGN | The back-out signal (ladder count drift) reads only Echo's log, and known false drift (CMT-5196) makes it noise | Fixed in the spec: Echo is the stated proxy; CMT-5196 is now a precondition of the rung |
| adversarial | DESIGN | The criterion is met mostly on idle hours; active-row drift is about 19% (feedback.triage) and 7.5% (evolution) | Recorded in the spec; the rung is withdrawn until CMT-5196 lands and fresh evidence on active rows is read; the criterion is unchanged |
| adversarial | DESIGN | The evolution adapter labels completed-and-archived actions `exitedOther: auto-expired` (14 days: 501 entered, 0 completed) | Added to CMT-5196 as its third defect; precondition |
| integration | DESIGN | Switch posture undefended as machine-local | Fixed: declared `unified` (code default the same on every machine; back-out by code revert); explicit `false` per machine shown in the pool read |
| integration | PRECISION | "next tick" vs ladder `restartNeeded: true` | Spec now says the off switch is certain after a restart |
| integration | PRECISION | Pool read 503 when local is off; mixed-version peers 503 | Added to the posture section |
| integration | PRECISION | `_instar_noMigrate` interaction | Moot now that no default is saved; stated |
| decision-completeness, lessons-aware, adversarial | PRECISION | maturation.fix is stepped, not hourly | Spec: the 14-day hourly test applies to the four hourly queues; maturation.fix reported only |
| decision-completeness, security | PRECISION | The resolver's full domain (non-boolean values are on) | Spec section 2 and the decision table list it |
| lessons-aware | PRECISION | Live-user proof of the Pace card | Added to the test plan: render at 1280x728 and 390x844 on a throwaway fleet agent in a booked turn |
| lessons-aware | PRECISION | ACT-2560 "within tolerance" vs `unexplainedExits` | Consistent: evolution exits are snapshot-derived, so Class A is a mismatch (subject to the 10% tolerance), not an unexplained exit; left behind |
| adversarial | PRECISION | Class B row 12-07 00:00 spans two windows | Left behind (the evidence record already describes it) |
| adversarial | PRECISION | The window starts only 2 h 40 min after the first interval row | Added to the spec |
| adversarial | PRECISION | The vacuous tuner clause proves nothing for a later tuner rung | Added to the spec |
| security | PRECISION | Fleet tuner works if an agent already set `tuner.enabled: true` | Left behind: the claim holds for the default; the next round should confirm the wording |
| security | PRECISION | Ledger files use the default umask | Left behind, one line for the side-effects doc |
| security | PRECISION | The side-effects tier said 1 | Fixed: Tier 2 recorded |
| scalability | PRECISION | Per-tick sync read of the state file; stepped queue reads every tick; retention sentence wrong; notices file never trimmed | Left behind for the side-effects doc |
| gate | flag | Keyword-only related-work scan | The next round should add a by-meaning search |
| gate | flag | Inherited fixed bars (Judgment Within Floors) | Not changed here: any criterion change is a separate decision (Ladder Operations, 2026-12-18) |

Design findings: 6 (round 1). The next round runs after CMT-5196 lands and the evidence is
re-read.
