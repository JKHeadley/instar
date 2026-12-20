# Convergence Report — Queue pace fleet rung

related-work-review-sha256: 15b1dd76fed58cefcaa7f143532cba859187ea47980e99821f0a04cb4f1ba69f

## Cross-model review: codex-cli:gpt-6.3-astra

A real outside-model pass ran in each of rounds 2 to 7, the last on the final text. Final verdict: MINOR
ISSUES, with precision findings only. In round 1 the outside pass was degraded.

## ELI10 Overview

Queue pace is an hourly tally of whether an agent's piles of work are shrinking or growing. It ran only
on development agents. This change turns it on for every agent. It measures and reports; the parts that
could act on their own stay off or in practice mode by default.

The main tradeoff is trust in the numbers. Round 1 stopped the change because the tally miscounted some
busy hours. Those mistakes were fixed first, and the past hours were run again through the fixed code.

## Original vs Converged

- **Nothing is saved to any agent's config.** The first version saved a default of "on", which could not
  be told apart from an owner's own choice. Now a missing setting means on, and undoing it is a code revert.
- **The counting fixes came first.** The adapter fix (PR #4759) and the tuner rule (PR #4778) merged
  before this rung, and the evidence was read again on busy hours.
- **A blocker was caught.** One text field in the ladder registry was longer than the parser allows. It
  would have made the whole registry fail to load. It is now short enough, and the real parser accepts the file.
- **Owner settings are a stated exception.** An agent whose owner had already set the tuner or live
  notices gets what that setting asks for once the tally runs.
- **Someone looks beyond Echo.** Seven days after release, three ordinary agents are checked for drift,
  incomplete hours, coverage and missing rows.

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 (2026-12-18) | six internal lenses, conformance gate; outside pass degraded | 6 | 13 | rung withdrawn; no saved default; preconditions added |
| 2 (2026-12-19) | one non-author reviewer across six lenses, outside model, conformance gate | 5 from the reviewer, 2 from the outside model | 4 | registry field, ladder contract text, parent spec, related work, live-hour count, exception, follow-up check |
| 3 (2026-12-19) | outside model, conformance gate; the same reviewer's recheck of round 2 | 3 | 1 | check covers missing rows and coverage; parent records the exception; e2e covers an hourly queue |
| 4 (2026-12-19) | outside model, conformance gate | 0 | 5 | decision rows classified; fixed limits given their own section; stepped-queue note |
| 5 (2026-12-19) | outside model, conformance gate | 2 (one a repeat) | 2 | follow-up check reports the incomplete share and never counts no activity as a pass; notices wording |
| 6 (2026-12-19) | outside model, conformance gate | 0 | 5 | the required Maturation plan section added afterwards; it restates the parent's plan |
| 7 (2026-12-19, confirming read) | outside model, conformance gate | 0 | 4 | none |

- Standards-Conformance Gate, round 1: ran (6 flags).
- Standards-Conformance Gate, round 2: ran four times on two texts (5, 5, 5, 6 flags).
- Standards-Conformance Gate, round 3: ran twice (5, 5 flags).
- Standards-Conformance Gate, round 4: ran twice (6 flags, fit `fit`; 5 flags, fit `weak`).
- Standards-Conformance Gate, round 5: ran twice (4, 4 flags).
- Standards-Conformance Gate, round 6: ran twice (4 flags, fit `weak`; 5 flags, fit `fit`).
- Standards-Conformance Gate, round 7, the final text: ran twice (6 flags, fit `weak`; 5 flags, fit `weak`). Standards
  flagged: Judgment Within Floors, Maturation Path, Multi-Machine, Observability, No Deferrals,
  Verify the State, Recall by Meaning. Each is answered in the catalog or listed under Left behind.

**How the internal lenses were run.** Round 1 used six separate reviewers. Round 2 used one non-author
reviewer who covered all six lenses, following the operator's one-review rule of 2026-12-08. That reviewer
rechecked the round 2 fixes and concurred. It did not read the changes made after round 2: the widened follow-up
check, the parent's exception sentence, the wording above and the two test additions. The outside model read the spec and
parent changes but not the tests.

## Experience fit

The person's goal is to ask "are you keeping up?" and get an answer from real numbers on any agent. The
ordinary journey delivers that with no setup, no new message and no approval. Contrast case: an agent with
no feedback pipeline still gets its promises and improvement items measured. Limit: the Pace card has not
yet been looked at on an ordinary agent; section 4 of the spec requires that before "done".

## Fixed limits

`fixed-limits: none` introduced. The graduation bars are the parent's and the ladder's. The conformance
gate flagged those inherited bars in every run. They are not changed here, because changing the criterion in the
same step that relies on it would weaken it.

## Proportion

Tier 2; a small source change with most lines in records and tests; ⚠ 7 rounds, one over the cap of 6.
The seventh only confirmed the text after a required section was added. That is high for the
source size. It was justified by two real defects: miscounted busy hours and
the registry that would not load.

## Left behind

- Publish the ladder's exact numerator: it is 12 drift rows in 1,350 intervals (0.89%). The 13th replayed
  drift row ends exactly at the window's start and is outside it.
- The parent says the tuner runs in dry-run on Echo at the development rung; it was never turned on. This
  belongs to the later tuner rung.
- The parent calls the off switch live; this spec promises it only after a restart, which is the safer reading.
- The spec does not say how CMT-5088 closes if a queue stays inactive for the seven days. The owner records
  the remaining uncertainty or looks again once activity resumes.
- Dormant live settings (tuner and notices both fully live) have no upgrade test of their own.
- The migration leaves an edited sentence alone; an unedited sentence inside an otherwise edited section is
  still refreshed, which is intended.
- The related-work scan is by name plus one search by meaning over stored facts, not over every spec.
- An owner's explicit "off" is set per machine (conformance gate, every run). It is shown in the pool read.
- After a lasting revert, one sentence in installed CLAUDE.md files needs reversing too (stated in section 3).
- Echo's own log is the recurring signal. The seven-day check is the one look beyond it.
- The `types.ts` queue pace comment sits above a neighbouring key; it did before this change.

## Full Findings Catalog

Round 1 is in `queuepace-fleet-review-round1.md`.

| round | reviewer | class | finding | resolution |
|---|---|---|---|---|
| 2 | non-author | DESIGN | `shippedOn.ref` of 212 characters breaks the whole ladder registry (cap 200) | Shortened; the real parser refuses the old file and accepts the new one |
| 2 | non-author | DESIGN | `shippedOn` is documented as "no longer reads its setting" | Contract comments widened; the switched-off reading stated in the spec |
| 2 | non-author | DESIGN | The parent spec still says the development gate decides | Both passages amended |
| 2 | non-author | DESIGN | Related work says no queue pace change merged | Rescanned; #4759 and #4778 listed |
| 2 | non-author | DESIGN | Live-hour count wrong (nine, should be ten); merge is not install | Corrected, with which rows certainly ran fixed code |
| 2 | non-author | PRECISION | The triage digest match is circular; idle hours not reported | Disclosed; replay v2 reports all 337 hours (0 drift) |
| 2 | non-author | PRECISION | Stale comments; side-effects wording | Fixed |
| 2, 3 | outside model, gate | DESIGN | Dormant owner settings become effective | Stated as an exception here and in the parent; one dry-run test; none of four local agents has such a setting |
| 2 | outside model | DESIGN | Rollback watches only Echo | Seven-day check on three ordinary agents |
| 2 | outside model | PRECISION | A revert leaves one installed sentence | Stated in section 3 |
| 3 | outside model | DESIGN | An agent that writes no rows escapes the check | Missing rows and coverage below 80% added |
| 3 | outside model | DESIGN | The e2e test covers only the stepped queue | It now asserts an hourly queue's first row; hourly scheduling over time stays with the unit tests |
| 3 | gate | flag | A fixed revert rule could overreact to one sparse queue | The owner now chooses repair or revert by how widely the cause applies |
| 4 | outside model | PRECISION | Five wording points | One fixed, the rest left behind, above |
| 5 | outside model | DESIGN | Dormant owner settings, raised again | Already decided; the resolver is the only change for the tuner and notices, and it is tested for a fleet agent |
| 5 | outside model | DESIGN | The check could pass with mostly incomplete hours or no activity | Both now reported, and no activity is never a pass |
| 6, 7 | outside model | PRECISION | Wording points, mostly repeated | Left behind, above |
| 7 | gate | flag | The stale sentence after a lasting revert is an untracked recommendation | Stated in the spec's rollback section as part of a lasting revert; nothing is owed unless a revert happens |

## Convergence verdict

Converged at round 6 and confirmed at round 7. The final round found nothing that changes what gets built; 11 items are left behind.
No tests have been run on this change yet. They run in the pipeline's booked turn.
